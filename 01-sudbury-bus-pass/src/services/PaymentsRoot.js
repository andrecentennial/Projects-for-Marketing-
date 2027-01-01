// Stripe's phone payment sheet needs its provider around the app. PaymentsRoot.web.js is
// the browser version, which pays on Stripe's own checkout page instead.
import { StripeProvider } from '@stripe/stripe-react-native';

export default function PaymentsRoot({ publishableKey, children }) {
  return (
    <StripeProvider publishableKey={publishableKey} merchantIdentifier="merchant.com.andreblake.northroute">
      {children}
    </StripeProvider>
  );
}
