import { useEffect, useState } from 'react';
import { BackHandler } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StripeProvider } from '@stripe/stripe-react-native';
import { getSession, getPendingCode } from './src/services/session';
import { wakeServer } from './src/services/api';
import { unlockWithBiometrics } from './src/services/biometrics';
import OnboardingScreen from './src/screens/OnboardingScreen';
import LockedScreen from './src/screens/LockedScreen';
import WalletScreen from './src/screens/WalletScreen';
import BuyPassScreen from './src/screens/BuyPassScreen';
import WhyScreen from './src/screens/WhyScreen';
import AccountScreen from './src/screens/AccountScreen';
import { startMonitoring, withMonitoring } from './src/services/monitoring';

const STRIPE_KEY = process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY;

// Tiny state-machine router: onboarding → locked → wallet ⇄ buy, wallet ⇄ why, wallet ⇄ account.
// Swap for React Navigation once there are more than a handful of screens.
startMonitoring();

function App() {
  const [screen, setScreen] = useState('loading');
  const [session, setSession] = useState(null);
  const [resume, setResume] = useState(null); // recovery code not yet confirmed as saved

  useEffect(() => {
    wakeServer();
    getSession().then(async (saved) => {
      if (!saved) return setScreen('onboarding');
      setSession(saved);
      // The app closed on the recovery-code screen: show the code again before anything else.
      const code = await getPendingCode();
      if (code) { setResume({ session: saved, recoveryCode: code }); return setScreen('onboarding'); }
      setScreen('locked');
      const ok = await unlockWithBiometrics();
      if (ok) setScreen('wallet');
    });
  }, []);

  // Android back button / gesture: from Buy, Why or Account go back to the wallet, not out of the app.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (['buy', 'why', 'account'].includes(screen)) { setScreen('wallet'); return true; }
      return false;
    });
    return () => sub.remove();
  }, [screen]);

  const unlock = async () => {
    if (await unlockWithBiometrics()) setScreen('wallet');
  };

  return (
    <SafeAreaProvider>
      <StripeProvider publishableKey={STRIPE_KEY} merchantIdentifier="merchant.com.andreblake.northroute">
        {screen === 'onboarding' && (
          <OnboardingScreen
            resume={resume}
            onDone={(newSession) => {
              setResume(null);
              setSession(newSession);
              setScreen('wallet');
            }}
          />
        )}
        {screen === 'locked' && <LockedScreen onUnlock={unlock} />}
        {screen === 'wallet' && <WalletScreen session={session} onBuy={() => setScreen('buy')} onWhy={() => setScreen('why')} onAccount={() => setScreen('account')}
          onSignedOut={() => { setSession(null); setScreen('onboarding'); }} />}
        {screen === 'buy' && (
          <BuyPassScreen session={session} onClose={() => setScreen('wallet')} />
        )}
        {screen === 'why' && <WhyScreen onClose={() => setScreen('wallet')} />}
        {screen === 'account' && (
          <AccountScreen session={session} onClose={() => setScreen('wallet')}
            onSignedOut={() => { setSession(null); setScreen('onboarding'); }} />
        )}
      </StripeProvider>
    </SafeAreaProvider>
  );
}

export default withMonitoring(App);
