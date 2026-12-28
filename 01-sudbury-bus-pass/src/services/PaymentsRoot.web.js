// On the web, card payments happen on Stripe's hosted checkout page (payments.web.js),
// so nothing needs wrapping.
export default function PaymentsRoot({ children }) {
  return children;
}
