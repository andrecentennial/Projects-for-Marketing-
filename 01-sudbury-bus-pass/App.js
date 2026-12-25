import { Fragment, useEffect, useState } from 'react';
import { BackHandler, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { StripeProvider } from '@stripe/stripe-react-native';
import { getSession, getPendingCode, getSavedLanguage } from './src/services/session';
import { wakeServer, api } from './src/services/api';
import { prepareLaunch } from './src/services/startup';
import LoadingScreen from './src/components/LoadingScreen';
import { t, setLanguage, getLanguage } from './src/lib/i18n';
import LanguageScreen from './src/screens/LanguageScreen';
import { unlockWithBiometrics } from './src/services/biometrics';
import OnboardingScreen from './src/screens/OnboardingScreen';
import LockedScreen from './src/screens/LockedScreen';
import WalletScreen from './src/screens/WalletScreen';
import BuyPassScreen from './src/screens/BuyPassScreen';
import WhyScreen from './src/screens/WhyScreen';
import AccountScreen from './src/screens/AccountScreen';
import LiveScreen from './src/screens/LiveScreen';
import { startMonitoring, withMonitoring } from './src/services/monitoring';

const STRIPE_KEY = process.env.EXPO_PUBLIC_STRIPE_PUBLISHABLE_KEY;

// Tiny state-machine router: onboarding → locked → wallet ⇄ buy, wallet ⇄ why, wallet ⇄ account, wallet ⇄ live.
// Swap for React Navigation once there are more than a handful of screens.
startMonitoring();

function App() {
  const [screen, setScreen] = useState('loading');
  const [session, setSession] = useState(null);
  const [resume, setResume] = useState(null); // recovery code not yet confirmed as saved

  // Loading screen: stays up while the server wakes, the sign-in is read and (if signed in)
  // the passes download, all at once. Capped in startup.js so it can't hang.
  const [launch, setLaunch] = useState(null);   // result of prepareLaunch once ready
  const [passes, setPasses] = useState(null);    // passes fetched during loading
  // Language: the saved choice, or null on first open (then the picker shows before sign-up).
  const [savedLang, setSavedLang] = useState(undefined); // undefined = still reading
  const [langKey, setLangKey] = useState(getLanguage()); // changing it re-draws every screen
  useEffect(() => {
    getSavedLanguage().then((code) => {
      if (code) { setLanguage(code); setLangKey(code); }
      setSavedLang(code);
    });
    prepareLaunch({ getSession, getPendingCode, wakeUp: wakeServer, fetchPasses: (tok) => api.passes(tok) })
      .then(setLaunch);
  }, []);
  const afterLoading = async () => {
    const r = launch;
    setSession(r.session);
    setPasses(r.passes);
    if (r.resume) setResume(r.resume);
    if (r.route === 'onboarding') return setScreen(savedLang || r.resume ? 'onboarding' : 'language');
    setScreen('locked');
    if (await unlockWithBiometrics()) setScreen('wallet');
  };

  // Android back button / gesture: from Buy, Why or Account go back to the wallet, not out of the app.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (screen === 'account-language') { setScreen('account'); return true; }
      if (['buy', 'why', 'account', 'live'].includes(screen)) { setScreen('wallet'); return true; }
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
        {screen === 'loading' && (
          <LoadingScreen ready={!!launch && savedLang !== undefined} onDone={afterLoading} source={require('./assets/lottie/loading.json')}
            title="NorthRoute" tagline={t('Your bus pass, ready when you are')} label={t('NorthRoute is loading')}
            colors={{ bg: '#0B1220', text: '#F4F7FB', soft: '#93A1B8' }} />
        )}
        {/* On tablets, foldables and Chromebooks, keep the pass in one comfortable column instead of stretching it. */}
        <View style={{ flex: screen === 'loading' ? 0 : 1, backgroundColor: '#0B1220' }}>
        <View style={{ flex: 1, width: '100%', maxWidth: 640, alignSelf: 'center' }}>
        <Fragment key={langKey}>
        {screen === 'language' && (
          <LanguageScreen onDone={(code) => { setSavedLang(code); setLangKey(code); setScreen('onboarding'); }} />
        )}
        {screen === 'account-language' && (
          <LanguageScreen onBack={() => setScreen('account')}
            onDone={(code) => { setSavedLang(code); setLangKey(code); setScreen('account'); }} />
        )}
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
        {screen === 'wallet' && <WalletScreen session={session} initialPasses={passes} onBuy={() => setScreen('buy')} onWhy={() => setScreen('why')} onAccount={() => setScreen('account')} onLive={() => setScreen('live')}
          onSignedOut={() => { setSession(null); setScreen('onboarding'); }} />}
        {screen === 'buy' && (
          <BuyPassScreen session={session} onClose={() => setScreen('wallet')} />
        )}
        {screen === 'why' && <WhyScreen onClose={() => setScreen('wallet')} />}
        {screen === 'live' && <LiveScreen onClose={() => setScreen('wallet')} />}
        {screen === 'account' && (
          <AccountScreen session={session} onClose={() => setScreen('wallet')} onLanguage={() => setScreen('account-language')}
            onSignedOut={() => { setSession(null); setScreen('onboarding'); }} />
        )}
        </Fragment>
        </View>
        </View>
      </StripeProvider>
    </SafeAreaProvider>
  );
}

export default withMonitoring(App);
