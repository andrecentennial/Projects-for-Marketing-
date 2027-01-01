import { initPaymentSheet, presentPaymentSheet } from '@stripe/stripe-react-native';
import { api } from './api';

/**
 * One-tap checkout using Stripe PaymentSheet.
 * - First purchase: rider enters card once (or uses Apple Pay / Google Pay).
 * - Server sets `setup_future_usage`, so the card is saved to the rider's Stripe customer.
 * - Every purchase after that: saved card is pre-selected → one tap + Face ID.
 */
// purchaseKey: one per purchase attempt. Sent twice (double tap, retry), it's still one purchase.
export async function buyPass(token, productId, purchaseKey) {
  const sheet = await api.paymentSheet(token, productId, purchaseKey);
  // Demo mode (server has no Stripe key yet): the server adds the pass with no payment.
  if (sheet.demo) return api.demoPurchase(token, productId, purchaseKey);
  const { paymentIntent, ephemeralKey, customer } = sheet;

  const init = await initPaymentSheet({
    merchantDisplayName: 'NorthRoute Sudbury',
    customerId: customer,
    customerEphemeralKeySecret: ephemeralKey,
    paymentIntentClientSecret: paymentIntent,
    allowsDelayedPaymentMethods: false,
    applePay: { merchantCountryCode: 'CA' },
    googlePay: { merchantCountryCode: 'CA', currencyCode: 'CAD', testEnv: true },
    returnURL: 'northroute://stripe-redirect',
  });
  if (init.error) throw new Error(init.error.message);

  const result = await presentPaymentSheet();
  if (result.error) {
    if (result.error.code === 'Canceled') return { cancelled: true };
    throw new Error(result.error.message);
  }
  return { paid: true };
}

// Phones pay in the in-app sheet, so there's never a browser return to read.
export function takeCheckoutResult() { return null; }
